# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Device Agent - QR Code Generator
Generates QR codes for device linking to enable parental control
"""

import qrcode
import logging
from typing import Optional
from PIL import Image, ImageDraw, ImageFont
import os

logger = logging.getLogger(__name__)


class QRCodeGenerator:
    """Generates QR codes for device enrollment and linking"""
    
    def __init__(self):
        self.qr_size = 300
        self.box_size = 10
        self.border = 4
        self.default_logo_size = 60
    
    def generate_linking_qr(self, registration_code: str, device_name: str = None) -> Image.Image:
        """
        Generate QR code for device linking
        
        Args:
            registration_code: 6-character registration code
            device_name: Optional device name to include in the URL
            
        Returns:
            PIL Image containing the QR code
        """
        try:
            # Create the URL for linking
            # Format: byebut://link?code=ABC123&device=DeviceName
            url = f"byebut://link?code={registration_code}"
            if device_name:
                url += f"&device={device_name.replace(' ', '%20')}"
            
            logger.info(f"Generating QR code for URL: {url}")
            
            # Create QR code
            qr = qrcode.QRCode(
                version=1,
                error_correction=qrcode.constants.ERROR_CORRECT_H,
                box_size=self.box_size,
                border=self.border,
            )
            
            qr.add_data(url)
            qr.make(fit=True)
            
            # Create QR code image
            qr_img = qr.make_image(fill_color="black", back_color="white")
            
            # Add ByeBut logo to center if available
            qr_img = self._add_logo_to_qr(qr_img)
            
            logger.info("QR code generated successfully")
            return qr_img
            
        except Exception as e:
            logger.error(f"Failed to generate QR code: {e}")
            raise
    
    def _add_logo_to_qr(self, qr_img: Image.Image) -> Image.Image:
        """Add ByeBut logo to the center of the QR code"""
        try:
            # Create a simple "BB" logo
            logo_size = self.default_logo_size
            logo = Image.new('RGBA', (logo_size, logo_size), (0, 0, 0, 0))
            draw = ImageDraw.Draw(logo)
            
            # Draw background circle
            draw.ellipse(
                [(0, 0), (logo_size, logo_size)],
                fill=(0, 120, 136, 255)  # Teal color with alpha
            )
            
            # Draw "BB" text
            try:
                font = ImageFont.truetype("arial.ttf", int(logo_size * 0.5))
            except:
                font = ImageFont.load_default()
            
            text = "BB"
            bbox = draw.textbbox((0, 0), text, font=font)
            text_width = bbox[2] - bbox[0]
            text_height = bbox[3] - bbox[1]
            
            position = ((logo_size - text_width) // 2, (logo_size - text_height) // 2)
            draw.text(position, text, fill=(255, 255, 255, 255), font=font)
            
            # Calculate position to center logo on QR code
            qr_width, qr_height = qr_img.size
            logo_position = ((qr_width - logo_size) // 2, (qr_height - logo_size) // 2)
            
            # Paste logo onto QR code
            qr_img.paste(logo, logo_position, logo)
            
            return qr_img
            
        except Exception as e:
            logger.warning(f"Failed to add logo to QR code: {e}")
            return qr_img
    
    def save_qr_to_file(self, qr_img: Image.Image, file_path: str) -> bool:
        """
        Save QR code image to file
        
        Args:
            qr_img: PIL Image containing QR code
            file_path: Path to save the QR code image
            
        Returns:
            True if successful, False otherwise
        """
        try:
            # Ensure directory exists
            os.makedirs(os.path.dirname(file_path), exist_ok=True)
            
            # Save the image
            qr_img.save(file_path, 'PNG')
            logger.info(f"QR code saved to: {file_path}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to save QR code to {file_path}: {e}")
            return False
    
    def generate_pairing_qr_with_instructions(self, registration_code: str, device_name: str = None) -> Image.Image:
        """
        Generate QR code with instructions for parents
        
        Args:
            registration_code: 6-character registration code
            device_name: Optional device name
            
        Returns:
            PIL Image containing QR code with instructions
        """
        try:
            # Generate the QR code
            qr_img = self.generate_linking_qr(registration_code, device_name)
            
            # Create a larger image with instructions
            width = 500
            height = 600
            combined_img = Image.new('RGB', (width, height), 'white')
            draw = ImageDraw.Draw(combined_img)
            
            # Try to load fonts
            try:
                title_font = ImageFont.truetype("arial.ttf", 24)
                text_font = ImageFont.truetype("arial.ttf", 16)
                code_font = ImageFont.truetype("arial.ttf", 32, index=0, encoding='unic')
            except:
                title_font = ImageFont.load_default()
                text_font = ImageFont.load_default()
                code_font = ImageFont.load_default()
            
            # Add title
            title = "Escanea para vincular"
            title_bbox = draw.textbbox((0, 0), title, font=title_font)
            title_width = title_bbox[2] - title_bbox[0]
            title_position = ((width - title_width) // 2, 20)
            draw.text(title_position, title, fill='black', font=title_font)
            
            # Add QR code
            qr_position = ((width - qr_img.size[0]) // 2, 60)
            combined_img.paste(qr_img, qr_position)
            
            # Add manual code as fallback
            manual_text = "O ingresa este código:"
            manual_bbox = draw.textbbox((0, 0), manual_text, font=text_font)
            manual_width = manual_bbox[2] - manual_bbox[0]
            manual_position = ((width - manual_width) // 2, 380)
            draw.text(manual_position, manual_text, fill='black', font=text_font)
            
            # Draw the code in large text
            code_position = ((width - 200) // 2, 410)
            draw.text(code_position, registration_code, fill=(0, 120, 136), font=code_font)
            
            # Add device name if available
            if device_name:
                device_text = f"Dispositivo: {device_name}"
                device_bbox = draw.textbbox((0, 0), device_text, font=text_font)
                device_width = device_bbox[2] - device_bbox[0]
                device_position = ((width - device_width) // 2, 460)
                draw.text(device_position, device_text, fill='gray', font=text_font)
            
            # Add instructions
            instructions = "1. Abre la app ByeBut en tu celular\n2. Ve a 'Agregar dispositivo'\n3. Escanea este QR o ingresa el código"
            y_position = 500
            for line in instructions.split('\n'):
                line_bbox = draw.textbbox((0, 0), line, font=text_font)
                line_width = line_bbox[2] - line_bbox[0]
                line_position = ((width - line_width) // 2, y_position)
                draw.text(line_position, line, fill='gray', font=text_font)
                y_position += 25
            
            return combined_img
            
        except Exception as e:
            logger.error(f"Failed to generate QR with instructions: {e}")
            # Fallback to simple QR
            return self.generate_linking_qr(registration_code, device_name)


# Global instance
qr_generator = QRCodeGenerator()